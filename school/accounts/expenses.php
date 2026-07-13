<?php
include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	
	 
	$pid = $_GET['pid'];
	$pdate = $_GET['pdate'];
	
	

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Expenses</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
</style>
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/main.css" />

<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>

</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
                
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                         <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:-3%;">
                                                    
                                               		  <tr class="me1">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">SCHOOL EXPENSES</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Select the fields below</td> 
                                                </tr>
      <form name="frm" action="" method="post">
                                                            
        <tr><td width="16%" class="gred">Expenses Name</td> <td colspan="2">
      <input type="hidden" name="pid" value="<?php echo $pid; ?>" />
      <input type="hidden" name="pdate" value="<?php  echo $pdate; ?>" />
      
      <select name="exname" required = "required">
      		<option value=""> -- Select Expenses --</option>
            <?php
			$ex_qu = mysql_query("SELECT expid, expense from schoolacc.st_expense	ORDER by expense");
			while($ex_rw = mysql_fetch_array($ex_qu))
			{
			?>
           	<option value="<?php echo $ex_rw['expid'] ?>"> <?php echo $ex_rw['expense'] ?> </option>
            
            <?php
			}
			?>
           
      </select> 
      &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
      	Amount
      	<input type="text" name="amt" size="10" required = "required" />
      	 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
         <input type='submit' class="ui-corner-all" id='send' name="send"  value='Add'/></td></tr>
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td>&nbsp;</td> 
                                                        <td></td></tr>
          </form>           
                                              </table>
                                                
                                  </td>        </tr>
                                  
       <tr>
       		<td>
            <?php
			if(isset($_POST['send']))
			{
				//get varibles
				$ex_date1 = $_POST['pdate'];
				$ex_date = $ex_date1;
				$ex_amount = $_POST['amt'];
				$ex_name = $_POST['exname'];
				$pid = $_POST['pid'];
				
					// get current year
						$qu_fy = mysql_query("SELECT session from schoolassess.current_session");
						$fy = mysql_fetch_array($qu_fy);
						$gt_fy = $fy['session'];
	
				$in_query = mysql_query("insert into schoolacc.expenses_tb
										(expid, fyear, pid, pdate, amount, userid)
										values('$ex_name','$gt_fy','$pid','$ex_date','$ex_amount', 'usid')") or die(mysql_error());
				
				
				$qu_fetch = mysql_query("SELECT t1.pid, t1.pdate, t1.amount, t1.expid, t2.expense from schoolacc.expenses_tb as t1
									left JOIN schoolacc.st_expense as t2 on t1.expid = t2.expid
									WHERE t1.pid = '$pid'");
				
			
			?>
            <table border="0">
            <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"> 
            	<td>No. </td>
            	<td>Expenses </td>
                <td>Amount </td>
                <td>Date</td>
            </tr>
            
            <?php
			$numb = 1;
				while($rw_fetch = mysql_fetch_array($qu_fetch))
				{
					if($numb%2 ==1 )
					{
			?>
            <tr style="background-color:#DDD">
            <td> <?php  echo $numb;?> </td>
             <td> <?php  echo $rw_fetch['expense'];?> </td>
              <td> <?php  echo $rw_fetch['amount'];?> </td>
               <td> <?php   
			   			$yr = substr($rw_fetch['pdate'],0,4);
						$mt = substr($rw_fetch['pdate'],5,2);
						$dy = substr($rw_fetch['pdate'],8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JANUARY";
							break;
							case 2:
							$month = "FEBRUARY";
							break;
							case 3:
							$month = "MARCH";
							break;
							case 4:
							$month = "APRIL";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUGUST";
							break;
							case 9:
							$month = "SEPTEMBER";
							break;
							case 10:
							$month = "OCTOBER";
							break;
							case 11:
							$month = "NOVEMBER";
							break;
							case 12:
							$month = "DECEMBER";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
			   ?> </td>
             </tr>
           
            
            <?php
					}
				else if($numb%2 ==0 )
					{
			?>
            
            <tr style="background-color:#AAA">
            <td> <?php  echo $numb;?> </td>
             <td> <?php  echo $rw_fetch['expense'];?> </td>
              <td> <?php  echo $rw_fetch['amount'];?> </td>
               <td> <?php 
			   $yr = substr($rw_fetch['pdate'],0,4);
						$mt = substr($rw_fetch['pdate'],5,2);
						$dy = substr($rw_fetch['pdate'],8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JANUARY";
							break;
							case 2:
							$month = "FEBRUARY";
							break;
							case 3:
							$month = "MARCH";
							break;
							case 4:
							$month = "APRIL";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUGUST";
							break;
							case 9:
							$month = "SEPTEMBER";
							break;
							case 10:
							$month = "OCTOBER";
							break;
							case 11:
							$month = "NOVEMBER";
							break;
							case 12:
							$month = "DECEMBER";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
			   
			   ?> </td>
             </tr>
            
            
            <?php
					}
					$numb ++;
				}
				
			?>
            <tr >
              <td>&nbsp;</td>
              <td>&nbsp;</td>
              <form name="fgr" method="post" action="pv.php" target="_blank">
              <td>
              <input type="hidden" name="ppid" value="<?php   echo $pid ?>" />
              	<input type='submit' class="ui-corner-all" id='send' name="send2"  value='send'/> 
              </td>
              </form>
              <td>&nbsp;</td>
            </tr>
            <?php
			}
			function getDate1($date1)
			{
			$day = substr($date1,3,2);
			$mon = substr($date1,0,2);
			$year = substr($date1,6,4);
			
			$date = $year. '-'.$mon. '-'.$day;
			return $date;
			
			}
			?>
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