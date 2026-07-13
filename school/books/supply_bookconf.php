<?php
include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;

	
		
		// get system date
		$tdate = date('Y-m-d');
					
	$uid = $usid;
	
	// get form variables
	$csession = $_POST['session'];
	$studid = $_POST['studid'];
	$buy = $_POST['buy'];
	$fdate = $_POST['fdate'];
	$mid = $_POST['mid'];
	$unt = $_POST['unt'];
	$bbd = $_POST['bbid'];	
	$deptid = $_POST['deptid'];
	$cid = $_POST['cid'];
	$type = $_POST['type'];
	
	
	$constud = count($mid);
	
	$fday = substr($fdate,3,2);
	$fmonth = substr($fdate,0,2);
	$fyear = substr($fdate,6,4);
	$pdate = $fyear.'-'.$fmonth.'-'.$fday;
	
	
	
	$amt = 0; 
	$smt = 0;
	
	for ($i = 0; $i < $constud; $i++)
	{		
		
		$amt = $buy[$i];
		
		/// CHECK FOR ACCURATE SUPPLY
		$qu_acy = mysql_query("select t1.bbid, t1.studid, t1.cid, t1.session, t1.bquant, t1.mid, t1.bamount, t1.btotal,   t3.material,
								squant, samount, dquant  from schoolmt.book_by as t1
								left join schoolmt.materials as t3 on t3.mid = t1.mid
								WHERE t1.mid = '$mid[$i]' and  t1.studid ='$studid' and session ='$csession' and  squant < dquant + $amt")
								or die(mysql_error()); 
		
		
		if(mysql_num_rows($qu_acy) == 1)
				{
					$qu =  mysql_query("select material from schoolmt.materials where mid = '$mid[$i]'")or die(mysql_error());
					$get_qu = mysql_fetch_array($qu); 
					echo  "You have issued << ". $get_qu['material'] . "  >> more that the required number"; exit;
				}
				else
				{
					
		//update student books bought
		$query_update =mysql_query("update schoolmt.book_by
						set dquant = dquant + '$buy[$i]', damount = samount + '$amt', ddate = '$pdate', paid = 1, duserid = '$usid', delivered = 1
						where bbid = '$bbd[$i]'") or die(mysql_error()); 
						
				
				if ($type[$i] == 2)		
				{		
		$query_sales = mysql_query("UPDATE schoolmt.stock_gage
									set squant = squant - $amt
								   where mid = '$mid[$i]' and deptid = '$deptid' and cid = '$cid'") or die(mysql_error());
				}
				else
				{
					
					$query_sales = mysql_query("UPDATE schoolmt.stock_gage
									set squant = squant - $amt
								   where mid = '$mid[$i]' and deptid = 0 and cid = 0") or die(mysql_error());
				}
	$smt += $amt; 
				}
		
	}
	 
	
	
	
	
								
	//fetch and display updated results
	
	$query_student = mysql_query("SELECT t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, '')) as name, t2.studid, 
								t3.class, t3.cid, t3.deptid
								from schoolinfo.student_tb as t2
								left JOIN schoolinfo.class as t3 on t2.class = t3.cid
								WHERE t2.studid ='$studid'");

	$fetch_result = mysql_fetch_array($query_student);
	//}
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Supply Materials</title>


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
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENTS SCHOOL MATERIALS DISBURSEMENT</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Confirmation ofSchool Items Delivery</td> 
                                                </tr>
      <form name="frm" action="supply_book_receipt.php" method="post" target="_blank">
                                                            
        <tr>
           <td colspan="3" align="center">
           <input type="hidden" name="studid" value="<?php $studid; ?>" />
           <input type="hidden" name="session" value="<?php echo $csession; ?>" />
        
           	<p> 
            	<?php echo $fetch_result['name']. " will be given ". $smt. " school material ";?>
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