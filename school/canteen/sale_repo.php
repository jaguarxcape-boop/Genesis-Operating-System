<?php
include_once("../connections/connection.php");
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Daily Food Sales</title>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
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
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">DAILY CANTEEN  SALES</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please Select Date below</td> 
                                                </tr>
      <form name="frm" action ="" method="post">
                                                            
        <tr>
          <td width="16%" class="gred">Select Date</td> <td colspan="2">
          	<input type="text" name="fdate" id="date1" size="20"  /> 
			&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
			Name of Sale's Person
            <select name="usid" required = "required">
            <option value=""> --- Select Name of Sale's Person ---</option>
        <?php
			
				$classquery= mysql_query("select t1.staffid, concat(lname, ' ' ,fname, ' ', mname) as nm, t2.userid from schoolinfo.staff_tb as t1			
										left join schoolinfo.system_user as t2 on t2.staffid = t1.staffid
										where t1.roleid = 12 and t1.transfer = 0");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['userid']; ?>"> <?php  echo $classrow['nm']; ?></option>
            <?php
			
					}
			?>
     </select>

          </td></tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td>
                  <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                  </td> 
                                                        <td></td></tr>
                                                        
          </form>           
          
          
          <tr>    
          		<td colspan="3"> 
                <?php
				if(isset($_POST['send']))
				{
					$fess_date = $_POST['fdate'];
					
					$date_fees = getDate1($fess_date);
					
					$query = mysql_query("SELECT sum(amount) as amt from schoolacc.fees_pay_tb
											WHERE tdate = '$date_fees'");
					$row = mysql_fetch_array($query);
					
					echo " Total feed collected on ". $fess_date . " is ". $row['amt'];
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
                </td>
                
             
          
          </tr>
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