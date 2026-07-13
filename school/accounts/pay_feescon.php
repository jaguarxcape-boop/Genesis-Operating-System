<?php
include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;

	
		
		// get system date
		$tdate = date('Y-m-d');
					
	$uid = $usid;
	
	// get form variables
	$csession = $_POST['csess'];
	$studid = $_POST['studid'];
	$amount1 = trim($_POST['pay']);
	$fdate = $_POST['fdate'];
	$fees_id = $_POST['fees_id'];
	$peswa = trim($_POST['pes']);
	$cheque = strtoupper($_POST['cheque']);
	$pamt = '0.'.$peswa;
	$amount = $amount1 + $pamt;
	
	
	$fday = substr($fdate,3,2);
	$fmonth = substr($fdate,0,2);
	$fyear = substr($fdate,6,4);
	$pdate = $fyear.'-'.$fmonth.'-'.$fday;
	
	
	
	//function converting numbers to words
		// function to convert int to words
	$nwords = array("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", 30 => "thirty", 40 => "forty", 50 => "fifty", 60 => "sixty", 70 => "seventy", 80 => "eighty", 90 => "ninety" );
function int_to_words($x)
       {
           global $nwords;
           if(!is_numeric($x))
           {
               $w = '#';
           }else if(fmod($x, 1) != 0)
           {
               $w = '#';
           }else{
               if($x < 0)
               {
                   $w = 'minus ';
                   $x = -$x;
               }else{
                   $w = '';
               }
               if($x < 21)
               {
                   $w .= $nwords[$x];
               }else if($x < 100)
               {
                   $w .= $nwords[10 * floor($x/10)];
                   $r = fmod($x, 10);
                   if($r > 0)
                   {
                       $w .= '-'. $nwords[$r];
                   }
               } else if($x < 1000)
               {
                   $w .= $nwords[floor($x/100)] .' hundred';
                   $r = fmod($x, 100);
                   if($r > 0)
                   {
                       $w .= ' and '. int_to_words($r);
                   }
               } else if($x < 100000)
               {
                   $w .= int_to_words(floor($x/1000)) .' thousand';
                   $r = fmod($x, 1000);
                   if($r > 0)
                   {
                       $w .= ' ';
                       if($r < 100)
                       {
                           $w .= 'and ';
                       }
                       $w .= int_to_words($r);
                   }
               } else {
                   $w .= int_to_words(floor($x/100000)) .' million';
                   $r = fmod($x, 100000);
                   if($r > 0)
                   {
                       $w .= ' ';
                       if($r < 100)
                       {
                           $word .= 'and ';
                       }
                       $w .= int_to_words($r);
                   }
               }
           }
           return $w;
       }
		
		$words = ucwords(int_to_words($amount1));
		$receiptno = genReceiptNo($fyear, $fmonth);
		if ($peswa =='')
		{
			$peswa = 0;
		}
		$pwords = ucwords(int_to_words($peswa));
		
		//echo $words. " ". genReceiptNo($fyear, $fmonth); exit;
		
		function genReceiptNo($yr, $mt)
	{
		
		switch($mt)
		{
			case 1:
				$lt ='A';
				break;
			case 2:
				$lt = 'B';
				break;
			case 3:
				$lt = 'C';
				break;
			case 4:
				$lt = 'D';
				break;
			case 5:
				$lt = 'E';
				break;
			case 6:
				$lt = 'F';
				break;
			case 7:
				$lt = 'G';
				break;
			case 8:
				$lt = 'H';
				break;
			case 9:
				$lt = 'I';
				break;
			case 10:
				$lt = 'J';
				break;
			case 11:
				$lt = 'K';
				break;
			case 12:
				$lt = 'L';
				break;
		}
		$rs ="SELECT max(receiptno) as id from schoolacc.fees_pay_tb
				WHERE receiptno like '$yr%'";
		$qu = mysql_query($rs);
		$rw =mysql_fetch_array($qu);
		$regno = substr($rw['id'],4,5);
		
		if($regno =='')
		{
			$id = $yr. "00001". $lt; 
		}
		else
		{
			$rgno = $regno+1;
			
			if(strlen($rgno) ==1)
			{
				$id = $yr.'0000'. $rgno. $lt;
			}
			else if (strlen($rgno) == 2)
			{
				$id = $yr.'000'. $rgno. $lt;
			}
			else if (strlen($rgno) == 3)
			{
				$id = $yr.'00'. $rgno. $lt;
			}
			else if (strlen($rgno) == 4)
			{
				$id = $yr.'0'. $rgno. $lt;
			}
			else if (strlen($rgno) == 5)
			{
				$id = $yr. $rgno. $lt;
			}
		 
		}
		return $id;	
	}
	
	// prevent duplication
	$pr_dup = mysql_query("SELECT studid, amount, fdate words from schoolacc.fees_pay_tb as t1
							where t1.studid = '$studid' and t1.amount ='$amount' and t1.fdate ='$pdate'");
	if(mysql_num_rows($pr_dup) ==1)
	{
		$qu_name = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name from schoolinfo.student_tb as t1
								where studid = '$studid'");
		$st_name = mysql_fetch_assoc($qu_name);
		$row_name = $st_name['name'];
		echo "You have already entered GH¢" . $amount . " as fees for ".$row_name . " on " . $pdate ; exit;
	}
	else
	{
	//insert into fees pay table
	$query_insert = mysql_query("insert into schoolacc.fees_pay_tb
								(studid,session, fdate, amount, userid, receiptno, words, st_fees_id,pwords, cheque, tdate)
								values('$studid','$csession','$pdate','$amount','$uid','$receiptno','$words','$fees_id','$pwords',
								'$cheque', '$tdate')");
	
	//update student terms fees list
	$query_update =mysql_query("UPDATE schoolacc.student_fees_list
								set amount_paid = amount_paid + '$amount', amount_left = amount_left - $amount
								WHERE st_fees_id = '$fees_id'");
								
	$qu_full_fees = mysql_query("UPDATE schoolacc.student_fees_list
								set full = 1 
								WHERE  st_fees_id = '$fees_id'  and  amount_paid >= total_amount ");
								
	//fetch and display updated results
	
	$query_result = mysql_query("SELECT regno, t1.studid, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, t2.arrears, 
								t2.amount_left, t3.class, t2.amount_paid, t4.amount from schoolinfo.student_tb as t1
								left JOIN schoolacc.student_fees_list as t2 on t2.studid = t1.studid
								left join schoolacc.fees_pay_tb as t4 on t4.st_fees_id = t2.st_fees_id
								left JOIN schoolinfo.class as t3 on t3.cid = t2.cid
								WHERE t4.receiptno ='$receiptno'") or die(mysql_error());
	$fetch_result = mysql_fetch_array($query_result);
	}
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Fees Payment</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
 
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENTS <span class="ui-corner-top" style="padding:1%;">FEES PAYMENT</span></td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Confirmation of fees paid</td> 
                                                </tr>
      <form name="frm" action="receipt.php" method="post" target="_blank">
                                                            
        <tr>
           <td colspan="3" align="center">
           <input type="hidden" name="studid" value="<?php $studid; ?>" />
           <input type="hidden" name="session" value="<?php echo $csession; ?>" />
           <input type="hidden" name="receiptno" value="<?php  echo $receiptno;?>" />
           	<p> 
            	<?php echo $fetch_result['name']. " has paid fees of ". $fetch_result['amount']. " Ghana cedis<br/> and is left with ".
				$fetch_result['amount_left']. " Ghana cedis" ;?>
            </p>
           </td></tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td width="44%"></td> <td width="40%"><input type='submit' class="ui-corner-all" id='send' name="send"  value='Print Reciept'/></td> 
                                                        <td width="16%"></td></tr>
          </form>           
                                              </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                            </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>