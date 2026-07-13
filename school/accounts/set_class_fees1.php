<?php
include_once("../connections/connection.php");
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Fees</title>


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
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENTS CLASS BILLING SYSTEM</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please Select Session , Class and Status Below</td> 
                                                </tr>
      <form name="frm" action="set_class_fees2.php" method="post">
                                                            
        <tr><td width="16%" class="gred">Session</td> <td colspan="2">
      <select name="session" required= "required">
      		<option value=""> -- Session --</option>
         <?php
		 $qu_session = mysql_query("SELECT next_session from schoolinfo.academic_year
									ORDER BY session desc 
									Limit 5");
			while($rw_sess = mysql_fetch_array($qu_session))
			{
		 ?>
            <option value="<?php echo $rw_sess['next_session']; ?>" > <?php echo $rw_sess['next_session']; ?> </option>
            <?php
			}
			?>
      </select>
      &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Class 
       <select name="class" required= "required">
        	<option value=""> --- Select Class ---</option>
            <?php
			
					$classquery= mysql_query("SELECT cid, class from schoolinfo.class
												where cid != 19");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
            <?php
			
					}
			?>
        </select>
                 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
        Status
        &nbsp;&nbsp;&nbsp; Day  
           <input type='radio' checked="checked" value="Day" name="dstatus"/>
          &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Boarder
           <input type='radio' value="Boarder" sex name="dstatus"/>
       </td></tr>
         
          
   
                                    <tr id='bgg'>
                                                             
                                                             
                                                             
                                                             
              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send1"  value='send'/></td> 
                                                        <td></td></tr>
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